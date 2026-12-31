/* featureos:scheduled-reports-module@1.0.8 */
import { Component } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '@/components/ui';

export const useBase = () => (useLocation().pathname.startsWith('/partner') ? '/partner/scheduled-reports' : '/admin/scheduled-reports');

class Catch extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="mx-auto max-w-md py-20 text-center"><h1 className="text-xl font-semibold">This reports page stopped working</h1><p className="mt-2 text-muted">Saved reports are safe and still go out on time.</p><div className="mt-6 flex flex-wrap justify-center gap-2"><Button variant="secondary" onClick={() => window.location.reload()}>Reload this page</Button><Button onClick={() => window.location.assign(this.props.base)}>All scheduled reports</Button></div></div>;
  }
}
/** A crash in this module leaves the rest of the console usable. */
export default function Boundary({ children }) {
  const { pathname } = useLocation();
  return <Catch key={pathname} base={useBase()}>{children}</Catch>;
}
