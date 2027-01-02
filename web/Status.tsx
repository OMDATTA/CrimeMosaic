import { useEffect, useState, Component, type ReactNode } from "react";
export function Availability() {
  const [online, set] = useState(navigator.onLine);
  const [status, update] = useState("");
  useEffect(() => {
    const sync = () => set(navigator.onLine);
    window.addEventListener("offline", sync);
    window.addEventListener("online", sync);
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      const register = () =>
        navigator.serviceWorker
          .register("/sw.js")
          .then((reg) => {
            const watch = () => {
              const sw = reg.installing;
              sw?.addEventListener("statechange", () => {
                if (
                  sw.state === "installed" &&
                  navigator.serviceWorker.controller
                )
                  update("Update ready · reopen after closing atlas tabs");
                if (sw.state === "redundant" && !reg.active)
                  update("Offline files unavailable");
              });
            };
            watch();
            reg.addEventListener("updatefound", watch);
          })
          .catch(() => update("Offline files unavailable"));
      if (document.readyState === "complete") void register();
      else window.addEventListener("load", register, { once: true });
    }
    return () => {
      window.removeEventListener("offline", sync);
      window.removeEventListener("online", sync);
    };
  }, []);
  return !online || status ? (
    <div role="status" className="connection">
      {online
        ? status
        : "Offline · saved archives only. Street tiles and live services may be unavailable."}
    </div>
  ) : null;
}
export class Recovery extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <section className="recovery" role="alert">
        <h1>Atlas view unavailable</h1>
        <p>
          Reload to retry. Any unsaved local import will need to be reopened.
        </p>
        <button className="primary" onClick={() => location.reload()}>
          Reload atlas
        </button>
      </section>
    ) : (
      this.props.children
    );
  }
}
