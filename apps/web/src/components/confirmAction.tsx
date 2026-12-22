import { createRoot } from "react-dom/client";
import { useId } from "react";
import WorkspaceFormDialog, { WorkspaceDialogHeader } from "./WorkspaceFormDialog";

function Confirmation({ message, label, danger, finish }: {
  message: string; label: string; danger: boolean; finish: (result: boolean) => void;
}) {
  const titleId = useId();
  return <WorkspaceFormDialog titleId={titleId} onClose={() => finish(false)}>
    <section className="hub-confirm">
      <WorkspaceDialogHeader titleId={titleId} onClose={() => finish(false)}>{label}</WorkspaceDialogHeader>
      <p>{message}</p>
      <footer className="workspace-dialog-actions">
        <button type="button" data-dialog-autofocus="" onClick={() => finish(false)}>Hủy</button>
        <button type="button" data-dialog-action={danger ? "danger" : "primary"} onClick={() => finish(true)}>{label}</button>
      </footer>
    </section>
  </WorkspaceFormDialog>;
}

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
    root.render(<Confirmation message={message} label={label} danger={danger} finish={finish} />);
  });
}
