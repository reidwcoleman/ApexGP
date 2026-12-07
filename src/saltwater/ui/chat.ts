/**
 * The chat: T (or /) opens a line at the bottom left, Enter sends, Esc closes. What you say shows in
 * the log for a while; a few words do things (see the game's onSay).
 */
export class Chat {
  open = false;
  private root: HTMLDivElement;
  private log: HTMLDivElement;
  private input: HTMLInputElement;
  onSay: ((text: string) => void) | null = null;
  /** asked to give pointer lock back after typing */
  onClose: (() => void) | null = null;

  constructor() {
    const css = document.createElement('style');
    css.textContent = `
#sw-chat { position: fixed; left: 20px; bottom: 380px; width: min(440px, 60vw); z-index: 25; font: 600 15px/1.35 'Barlow', sans-serif; pointer-events: none; }
#sw-chat .log div { color: #fff; text-shadow: 0 1px 3px #000, 0 0 2px #000; padding: 2px 0; transition: opacity 1s; }
#sw-chat .log div b { color: #ffd166; margin-right: 6px; }
#sw-chat .log div.sys b { color: #7dffb0; }
#sw-chat input { display: none; width: 100%; box-sizing: border-box; margin-top: 6px; padding: 9px 12px; border-radius: 8px; border: 1px solid rgba(255,255,255,.25); background: rgba(10,12,18,.78); color: #fff; font: 600 15px 'Barlow', sans-serif; outline: none; pointer-events: auto; }
#sw-chat.on input { display: block; }
#sw-chat.on .log div { opacity: 1 !important; }
`;
    document.head.appendChild(css);
    this.root = document.createElement('div');
    this.root.id = 'sw-chat';
    this.log = document.createElement('div');
    this.log.className = 'log';
    this.input = document.createElement('input');
    this.input.maxLength = 120;
    this.input.placeholder = 'Say something (Enter to send, Esc to close)';
    this.root.append(this.log, this.input);
    document.body.appendChild(this.root);
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const t = this.input.value.trim();
        this.input.value = '';
        this.close();
        if (t) {
          this.line('Nico', t);
          this.onSay?.(t);
        }
      } else if (e.key === 'Escape') {
        this.input.value = '';
        this.close();
      }
    });
  }

  show() {
    if (this.open) return;
    this.open = true;
    this.root.classList.add('on');
    document.exitPointerLock?.();
    // (the key that opened it must not land in the box)
    setTimeout(() => this.input.focus(), 0);
  }

  close() {
    this.open = false;
    this.root.classList.remove('on');
    this.input.blur();
    this.onClose?.();
  }

  /** a line in the log; it fades after a while */
  line(who: string, text: string, sys = false) {
    const d = document.createElement('div');
    if (sys) d.className = 'sys';
    const b = document.createElement('b');
    b.textContent = who + ':';
    d.append(b, document.createTextNode(text));
    this.log.appendChild(d);
    while (this.log.children.length > 7) this.log.firstChild!.remove();
    setTimeout(() => (d.style.opacity = '0'), 9000);
    setTimeout(() => d.remove(), 10500);
  }
}
