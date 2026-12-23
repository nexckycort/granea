export type Action = {
  text: string;
  style?: 'cancel' | 'default' | 'destructive';
  onPress?: () => void;
};
type Dialog = { title: string; message?: string; actions: Action[] };

export function createDialogs() {
  const queue: Dialog[] = [];
  const hosts: symbol[] = [];
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(listener => listener());
  function finish(dialog: Dialog, action?: Action) {
    if (queue[0] !== dialog) return;
    queue.shift();
    notify();
    action?.onPress?.();
  }
  return {
    subscribe(this: void, listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    mount(host: symbol) {
      hosts.push(host);
      notify();
      return () => {
        hosts.splice(hosts.indexOf(host), 1);
        notify();
      };
    },
    /** The modal in front, or undefined for the root view. */
    top: () => hosts.at(-1),
    /** Whether a sheet or another modal is on screen. */
    covered: () => hosts.length > 0,
    current: (host?: symbol) => hosts.at(-1) === host ? queue[0] : undefined,
    show(this: void, title: string, message?: string, actions: Action[] = []) {
      queue.push({title, message, actions});
      notify();
    },
    finish,
    cancel(dialog: Dialog) {
      finish(dialog, dialog.actions.find(action => action.style === 'cancel'));
    },
  };
}
