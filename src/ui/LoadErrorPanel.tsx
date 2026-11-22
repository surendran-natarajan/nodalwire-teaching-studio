export interface LoadErrorInfo {
  readonly fileName: string;
  readonly message: string;
  readonly details: readonly string[];
}

interface LoadErrorPanelProps {
  readonly error: LoadErrorInfo;
  readonly onDismiss: () => void;
}

/** Explains why a lesson could not be opened. Shown in-app, never as a system popup. */
export function LoadErrorPanel({ error, onDismiss }: LoadErrorPanelProps) {
  return (
    <div className="load-error" role="alert" data-testid="load-error">
      <div className="load-error-header">
        <strong>Could not open {error.fileName || "the lesson"}</strong>
        <button type="button" onClick={onDismiss} aria-label="Dismiss">
          ×
        </button>
      </div>
      <p>{error.message}</p>
      {error.details.length > 0 && (
        <ul>
          {error.details.map((detail, i) => (
            <li key={i}>{detail}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
