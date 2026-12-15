import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected rendering error" };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Keep error handling quiet and free of sensitive payload logs
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--bg)] p-6">
          <div className="max-w-md w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
            <h1 className="text-base font-medium text-[var(--text-primary)]">
              View failed to render
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="h-9 px-4 text-xs font-medium rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] transition-colors cursor-pointer"
            >
              Retry view
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
