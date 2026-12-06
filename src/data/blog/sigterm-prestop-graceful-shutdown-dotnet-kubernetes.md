---
title: "SIGTERM, preStop and the 30 Seconds Nobody Reads About"
description: "Why .NET services on Kubernetes drop requests during every rolling update, and how to fix it: the pod termination sequence, the endpoint removal race, preStop sleep hooks, terminationGracePeriodSeconds vs HostOptions.ShutdownTimeout, PID 1 in Docker, and draining background workers."
pubDatetime: 2027-01-08T06:00:00Z
tags:
  - dotnet
  - kubernetes
  - devops
featured: false
draft: false
mainImage: ../../assets/images/sigterm-prestop-graceful-shutdown-dotnet-kubernetes.webp
mainImageAlt: "A monkey waiter flips the door sign to CLOSED under a clock showing 30s, while a sleepy robot doorman keeps letting a queue of walking envelopes into the diner."
mainImageCaption: "The kitchen is closed. Nobody told the doorman."
mainImageCredit: MonkeyProof internal artwork
---

## TL;DR

If your .NET service on Kubernetes throws a handful of 502s or connection resets on every deploy, it's almost certainly the shutdown, not the startup. When Kubernetes terminates a pod, it removes the pod from the Service endpoints and sends SIGTERM *at the same time*, so for a few seconds traffic still arrives at a process that's already shutting down. The fix is a short `preStop` sleep so the endpoint removal wins the race, a `terminationGracePeriodSeconds` that is longer than the sleep plus .NET's own `ShutdownTimeout` (both default to 30 seconds, which is exactly the problem), an entrypoint where your app is PID 1 so it actually receives the signal, and background workers that respect their `stoppingToken`. Four small settings, zero dropped requests.

---

## The Five Errors per Deploy

Every team running on Kubernetes eventually notices a pattern in the dashboards: a small spike of errors every time a deployment rolls out. Not many. Five, ten, a few dozen. Just enough to set off an alert at 2% error rate, never enough for anyone to make it a priority.

<!-- TODO anecdote (Davide): the first time you noticed deploy-time errors on a .NET service on Kubernetes. How you found out (alerts, a customer, a load test) and how long it took to connect it to pod termination. Keep it anonymous. -->

The usual first guess is readiness probes, and people spend a day tuning them. Readiness is about pods *starting*. The errors come from pods *stopping*. To see why, you need the exact sequence of what Kubernetes does when it kills a pod. It's in the docs, in a section that I'm fairly sure most of us have scrolled past.

---

## What Kubernetes Actually Does

When a pod is deleted (rolling update, scale down, node drain), the [termination sequence](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination) goes roughly like this:

1. The pod is marked `Terminating` and the grace period clock starts: `terminationGracePeriodSeconds`, **30 seconds by default**.
2. **In parallel:**
   - The kubelet runs the container's `preStop` hook, if there is one, and then sends **SIGTERM** to the container's main process.
   - The endpoints controller removes the pod from the Service's EndpointSlices, and that change propagates to kube-proxy on every node, to ingress controllers, to service meshes, to anything that routes traffic.
3. If the process is still running when the grace period ends, the kubelet sends **SIGKILL**. No negotiation.

The key word is *parallel*. SIGTERM and endpoint removal aren't ordered. The kubelet on one node sends the signal right away, while the endpoint update has to travel through the API server to every proxy in the cluster. On a busy cluster that propagation takes a few seconds.

So for a few seconds, your app has received SIGTERM, Kestrel has stopped accepting connections, and the load balancer is still sending it traffic. Those are your errors.

<figure>
  <img
    src="/images/pod-termination-race.webp"
    alt="Chalkboard timeline titled Pod Shutdown Race: the Kubelet lane sends SIGTERM at t=0 and the app stops, the Ingress lane removes the endpoint at 3s, and the red gap between them, labelled 502 Zone, has a monkey falling into it."
  />
  <figcaption>Illustrative timing. Your gap might be shorter, longer, or a different shade of red.</figcaption>
</figure>

---

## Fix 1: Lose the Race on Purpose

There's no flag that orders the two lanes, so the standard fix is crude and effective: delay the SIGTERM. A `preStop` hook that sleeps a few seconds gives the endpoint removal time to propagate, while the app keeps serving the requests that still arrive.

The old way was an `exec` hook running `sleep`:

```yaml
lifecycle:
  preStop:
    exec:
      command: ["sleep", "5"]
```

That needs a `sleep` binary in the image, and the slim .NET images (chiseled, distroless) don't have a shell or coreutils. The hook fails, Kubernetes logs a `FailedPreStopHook` event, and the container gets SIGTERM straight away, which is exactly what you were trying to avoid. Quietly.

Kubernetes now has a native `sleep` action, alpha in 1.29, beta and on by default in 1.30, no binary needed:

```yaml file=deployment.yaml
spec:
  template:
    spec:
      terminationGracePeriodSeconds: 45
      containers:
        - name: api
          image: ghcr.io/acme/orders-api:1.4.2
          lifecycle:
            preStop:
              sleep:
                seconds: 5
```

<!-- TODO verify: the release where the preStop sleep action went GA (sources point to 1.34) before publishing; adjust the sentence above if you want to mention it. -->

How long? There's no universal number. A few seconds covers most clusters; with a service mesh or an external load balancer that polls health checks, it can take longer. Measure it: run a load test during a rollout and increase the sleep until the errors disappear, then add a little margin.

---

## Fix 2: Do the Math on the 30 Seconds

Here's the part that bites .NET specifically. When the generic host receives SIGTERM, it triggers `ApplicationStopping`, asks Kestrel to stop accepting new connections and drain the active ones, and stops the hosted services. All of that has a timeout: [`HostOptions.ShutdownTimeout`](https://learn.microsoft.com/aspnet/core/fundamentals/host/generic-host#shutdown-timeout), **30 seconds by default** since .NET 6 (it was 5 seconds before).

Kubernetes' grace period is also 30 seconds. And it starts *before* the preStop hook, not after. So with a 5-second preStop sleep and both defaults:

| Time | What happens |
| --- | --- |
| 0 s | Pod terminating, preStop sleep starts, grace period clock starts |
| 5 s | SIGTERM, .NET starts its 30-second graceful shutdown |
| 30 s | Kubernetes grace period ends: **SIGKILL** |
| 35 s | When .NET would have given up on its own |

Any request or background job that needed more than 25 seconds to finish gets killed mid-flight. The two defaults look like they were chosen to match, and that's precisely why they don't work together.

The rule: **`terminationGracePeriodSeconds` > preStop sleep + `ShutdownTimeout` + a margin.** Either raise the grace period (as in the YAML above, 45 seconds) or lower .NET's timeout to what your requests actually need:

```csharp file=Program.cs
var builder = WebApplication.CreateBuilder(args);

// Must fit inside terminationGracePeriodSeconds minus the preStop sleep.
builder.Services.Configure<HostOptions>(options =>
{
    options.ShutdownTimeout = TimeSpan.FromSeconds(30);
});
```

Pick the timeout from data: if your slowest normal request takes two seconds, 30 seconds of draining is generous. If you have uploads or long-polling, it may not be enough, and you'll want to know that before a deploy finds out for you.

---

## Fix 3: Make Sure the Signal Arrives

All of this assumes SIGTERM reaches your .NET process. Inside a container, the signal goes to PID 1. If PID 1 is a shell instead of your app, the shell gets it and, by default, doesn't forward it. Your app never hears about the shutdown, serves requests happily until second 30, and gets SIGKILLed. Graceful shutdown code that never runs is the most well-tested code in your repo: it's never failed once.

The classic culprit is the shell form of `ENTRYPOINT`:

```dockerfile
# Shell form: PID 1 is /bin/sh, SIGTERM doesn't reach dotnet  # [!code --]
ENTRYPOINT dotnet Orders.Api.dll  # [!code --]
# Exec form: dotnet is PID 1 and receives SIGTERM  # [!code ++]
ENTRYPOINT ["dotnet", "Orders.Api.dll"]  # [!code ++]
```

Same problem with wrapper scripts (`entrypoint.sh` that sets a few variables and then runs the app): end them with `exec dotnet Orders.Api.dll`, so the app replaces the shell instead of running as its child.

Quick check: `kubectl exec <pod> -- cat /proc/1/cmdline` should show your app, not a shell. (On images without `cat`, `kubectl debug` with an ephemeral container does the job.)

---

## Fix 4: Drain the Background Work

HTTP requests are the easy part, Kestrel drains them for you. Background work is yours. A `BackgroundService` gets a `stoppingToken` that's cancelled when shutdown starts, and the host waits for `ExecuteAsync` to return, up to the `ShutdownTimeout`.

Two common ways to get it wrong:

- **Ignoring the token.** A loop that never checks `stoppingToken` runs until SIGKILL. Whatever it was in the middle of (a batch, a file, a message) gets cut in half.
- **Passing the token to the work itself.** Cancelling the *current* message's database call halfway through is often worse than finishing it. Use the token to stop *taking new work*, and let the current unit finish.

```csharp file=OrderEventsWorker.cs
public sealed class OrderEventsWorker(IQueueClient queue, IServiceScopeFactory scopes, ILogger<OrderEventsWorker> logger)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            QueueMessage? message;
            try
            {
                // The token stops us from waiting for NEW work...
                message = await queue.ReceiveAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            if (message is null) continue;

            // ...but the message we already have gets finished properly.
            await using var scope = scopes.CreateAsyncScope();
            var handler = scope.ServiceProvider.GetRequiredService<OrderEventHandler>();
            await handler.HandleAsync(message, CancellationToken.None);
            await queue.CompleteAsync(message, CancellationToken.None);
        }

        logger.LogInformation("Worker stopped cleanly");
    }
}
```

`IQueueClient` here stands in for whatever broker client you use. The shape is what matters. And if a unit of work can take longer than the shutdown timeout, it needs to be resumable or idempotent anyway, because SIGKILL, OOM kills, and node failures don't wait for anyone. (I wrote about that in [Exactly-Once Delivery Is a Lie](/posts/exactly-once-delivery-is-a-lie/).)

---

## Putting It Together

The checklist I now apply to every .NET service before it goes to a cluster:

- `ENTRYPOINT` in exec form, or wrapper scripts ending with `exec`. The app is PID 1.
- A `preStop` sleep (native `sleep` action on recent Kubernetes), sized by measuring a rollout under load.
- `terminationGracePeriodSeconds` larger than preStop + `ShutdownTimeout` + margin. Written down next to each other, with a comment explaining the sum.
- Background services that stop taking new work on `stoppingToken` and finish the current unit.
- A `PodDisruptionBudget`, so node drains don't take down all replicas at once. That's a different problem, but it usually shows up in the same incident review.
- A load test during a rolling update, in CI or at least before go-live. Zero errors, or it isn't done.

<!-- TODO (Davide): would you add or remove anything from this checklist based on your clusters? Ingress controller specifics (NGINX ingress, Traefik, a cloud LB) are worth a sentence if you have real experience with one. -->

---

## Lessons Learned

- Deploy-time errors on Kubernetes are usually a shutdown problem: SIGTERM and endpoint removal happen in parallel.
- A short preStop sleep lets endpoint removal propagate before the app stops accepting traffic. Use the native `sleep` action on slim images.
- The grace period includes the preStop hook. .NET's `ShutdownTimeout` and Kubernetes' grace period both default to 30 seconds, so with any preStop at all, the defaults guarantee SIGKILL for slow work.
- If the app isn't PID 1, it may never see SIGTERM. Use exec-form entrypoints.
- Background workers should use the stopping token to stop accepting work, not to abort the work in progress.

---

## Conclusion

Graceful shutdown is one of those things that works perfectly in every environment except the one with real traffic. The individual fixes are tiny: one line in a Dockerfile, three lines of YAML, one option in `Program.cs`. The hard part is knowing that the 30 seconds belong to Kubernetes, not to you, and that the clock starts before your app hears anything.

Run a load test during your next rollout. If the error graph is flat, buy yourself a coffee. If it isn't, you now know where to look.

---

## Further Reading

- [Pod termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination), Kubernetes documentation
- [Container lifecycle hooks](https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/), Kubernetes documentation
- [KEP-3960: Pod lifecycle sleep action](https://github.com/kubernetes/enhancements/blob/master/keps/sig-node/3960-pod-lifecycle-sleep-action/README.md)
- [.NET Generic Host: host shutdown](https://learn.microsoft.com/dotnet/core/extensions/generic-host#host-shutdown), Microsoft Learn
- [Background tasks with hosted services](https://learn.microsoft.com/aspnet/core/fundamentals/host/hosted-services), Microsoft Learn

## Practical Next Steps

1. Run `kubectl exec <pod> -- cat /proc/1/cmdline` on one of your services and check what PID 1 is.
2. Put `terminationGracePeriodSeconds`, the preStop sleep and `ShutdownTimeout` side by side and check the sum.
3. Run a load test (k6, bombardier, anything) while you trigger `kubectl rollout restart` and count the errors.
4. Grep your `BackgroundService` classes for loops that never look at `stoppingToken`.
