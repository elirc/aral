import { Component, type ReactNode } from "react";

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error): void {
    console.error("ErrorBoundary caught:", error);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-md p-6 text-center">
          <h1 className="mb-2 text-xl font-bold text-red-600">Something broke</h1>
          <p className="mb-4 break-words text-sm text-gray-600">{this.state.error.message}</p>
          <button
            className="rounded-xl bg-brand px-6 py-3 font-bold text-white"
            onClick={() => {
              this.setState({ error: null });
              window.location.hash = "#/";
            }}
          >
            Back to the path
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
