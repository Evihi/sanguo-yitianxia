import factions from '../data/factions.json' with { type: 'json' };
import { BACKUP_KEY, describeSnapshot, parseIncomingSnapshot, restoreBackup, restoreSnapshot, type SaveSnapshot } from '../state/saveTransfer';

const oldPorts = [5174, 5175, 5176] as const;

export function saveRecoveryMarkup(): string {
  return `<section id="save-recovery-panel" class="save-recovery-panel"><h2>找回旧存档</h2><p>浏览器会按网址保存进度。此前游戏曾使用 5174、5175、5176 端口；点击查找可读取同一浏览器里的旧进度。恢复前会备份当前存档，可撤销一次。</p><div class="save-recovery-actions"><button data-recovery-scan type="button">查找旧端口存档</button><button data-recovery-undo type="button" ${localStorage.getItem(BACKUP_KEY) ? '' : 'disabled'}>撤销上次恢复</button></div><div class="save-recovery-results" aria-live="polite">尚未查找。旧网址需仍可访问；没有找到时，旧存档不会被删除。</div></section>`;
}

export function mountSaveRecovery(root: HTMLElement): () => void {
  const panel = root.querySelector<HTMLElement>('#save-recovery-panel');
  if (!panel) return () => {};
  const results = panel.querySelector<HTMLElement>('.save-recovery-results')!;
  const frames = new Map<number, HTMLIFrameElement>();
  const found = new Map<number, SaveSnapshot>();
  let scanTimer: number | undefined;
  let scanning = false;

  const draw = () => {
    results.replaceChildren();
    if (!found.size) {
      results.textContent = scanning ? '正在检查旧网址……' : '没有找到可读取的旧存档。旧网址关闭或使用了另一个浏览器时，可先打开原网址再重试。';
      return;
    }
    for (const [port, snapshot] of found) {
      const summary = describeSnapshot(snapshot);
      const faction = factions.find((entry) => entry.id === summary.factionId)?.name ?? '未选势力';
      const row = document.createElement('div');
      row.className = 'save-recovery-row';
      const label = document.createElement('span');
      label.textContent = `旧网址 ${port} · ${faction} · 已通关 ${summary.completedLevels} 关${summary.hasBattle ? ' · 含战斗进度' : ''}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.recoverPort = String(port);
      button.textContent = '恢复此存档';
      row.append(label, button);
      results.append(row);
    }
  };

  const onMessage = (event: MessageEvent) => {
    if (!/^http:\/\/127\.0\.0\.1:517[456]$/.test(event.origin)) return;
    const port = Number(event.origin.slice(-4));
    const frame = frames.get(port);
    if (!frame || event.origin !== `http://127.0.0.1:${port}` || event.source !== frame.contentWindow) return;
    if (!event.data || event.data.kind !== 'sanguo-save-bridge-v1') return;
    const snapshot = parseIncomingSnapshot(event.data.saves);
    if (snapshot) { found.set(port, snapshot); draw(); }
  };
  window.addEventListener('message', onMessage);

  panel.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.hasAttribute('data-recovery-scan')) {
      frames.forEach((frame) => frame.remove());
      frames.clear(); found.clear(); scanning = true; draw();
      if (scanTimer !== undefined) window.clearTimeout(scanTimer);
      for (const port of oldPorts) {
        const frame = document.createElement('iframe');
        frame.hidden = true;
        frame.title = `旧存档 ${port}`;
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.src = `http://127.0.0.1:${port}/save-bridge.html`;
        frames.set(port, frame);
        document.body.append(frame);
      }
      scanTimer = window.setTimeout(() => {
        scanning = false;
        frames.forEach((frame) => frame.remove());
        frames.clear(); draw();
      }, 3500);
      return;
    }
    const port = Number(button.dataset.recoverPort);
    if (found.has(port)) {
      if (!window.confirm(`确定恢复旧网址 ${port} 的存档吗？当前存档会先备份，可在设置中撤销一次。`)) return;
      try { restoreSnapshot(localStorage, found.get(port)!); location.reload(); }
      catch (error) { window.alert(`恢复失败：${error instanceof Error ? error.message : '未知错误'}`); }
      return;
    }
    if (button.hasAttribute('data-recovery-undo') && window.confirm('确定撤销上次存档恢复吗？')) {
      try { if (restoreBackup(localStorage)) location.reload(); else window.alert('没有可用的恢复备份。'); }
      catch (error) { window.alert(`撤销失败：${error instanceof Error ? error.message : '未知错误'}`); }
    }
  });

  return () => {
    window.removeEventListener('message', onMessage);
    if (scanTimer !== undefined) window.clearTimeout(scanTimer);
    frames.forEach((frame) => frame.remove());
  };
}
