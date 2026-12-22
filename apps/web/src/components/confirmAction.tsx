import { createRoot } from "react-dom/client";
import WorkspaceFormDialog from "./WorkspaceFormDialog";

/** Resolve only after the modal is removed and focus has returned to its opener. */
export function confirmAction(message: string, label = "Xác nhận", danger = true): Promise<boolean> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  return new Promise(resolve => {
    function finish(result: boolean) {
      root.unmount();
      host.remove();
      resolve(result);
    }
    root.render(<WorkspaceFormDialog titleId="confirm-title" onClose={() => finish(false)}>
      <section className="hub-confirm">
        <h2 id="confirm-title">{label}</h2>
        <p>{message}</p>
        <footer><button type="button" onClick={() => finish(false)}>Hủy</button>
          <button type="button" data-danger={danger} onClick={() => finish(true)}>{label}</button>
        </footer>
      </section>
    </WorkspaceFormDialog>);
  });
}
