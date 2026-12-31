import { Component } from 'react';

export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="mx-auto max-w-md px-4 py-24 text-center"><h1 className="text-xl font-semibold">This page stopped working</h1><p className="mt-2 text-muted">Reload to continue. Anything you saved is safe.</p><button type="button" className="mt-6 min-h-11 rounded-md bg-primary px-4 font-semibold text-on-primary" onClick={() => window.location.reload()}>Reload page</button></div>;
  }
}
