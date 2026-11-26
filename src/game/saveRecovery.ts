import factions from '../data/factions.json' with { type: 'json' };
import { BACKUP_KEY, describeSnapshot, parseIncomingSnapshot, restoreBackup, restoreSnapshot, exportSaveFile, parseSaveFile, type SaveSnapshot } from '../state/saveTransfer.ts';

const oldPorts = [5174, 5175, 5176] as const;

export function saveRecoveryMarkup(): string {
  const localMode = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  return `<section id="save-recovery-panel" class="save-recovery-panel"><h2>存档备份与找回</h2><p>可下载 JSON 备份并在同一或另一浏览器导入。导入前会校验格式并备份当前进度；覆盖前须确认。</p><div class="save-recovery-actions"><button data-save-export type="button">导出存档 JSON</button><button data-save-import type="button">导入存档 JSON</button><input id="save-import-file" type="file" accept="application/json,.json" hidden></div>${localMode ? '<p>此前游戏曾使用 5174、5175、5176 端口；旧端口仍在线时，也可在同一浏览器中查找。</p>' : ''}<div class="save-recovery-actions">${localMode ? '<button data-recovery-scan type="button">查找旧端口存档</button>' : ''}<button data-recovery-undo type="button" ${localStorage.getItem(BACKUP_KEY) ? '' : 'disabled'}>撤销上次恢复</button></div><div class="save-recovery-results" aria-live="polite">${localMode ? '尚未查找。旧网址需仍可访问；没有找到时，旧存档不会被删除。' : '可导入先前下载的 JSON 存档。'}</div></section>`;
}

export function mountSaveRecovery(root: HTMLElement): () => void {
  const panel = root.querySelector<HTMLElement>('#save-recovery-panel');
  if (!panel) return () => {};
  const results = panel.querySelector<HTMLElement>('.save-recovery-results')!;
  const fileInput = panel.querySelector<HTMLInputElement>('#save-import-file')!;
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
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]; fileInput.value = '';
    if (!file || file.size > 6_000_000) { if (file) window.alert('存档文件过大。'); return; }
    const snapshot = parseSaveFile(await file.text());
    if (!snapshot) { window.alert('存档格式、版本或数据校验未通过，未修改当前进度。'); return; }
    if (!window.confirm('确定导入此存档并覆盖当前进度吗？当前进度会先备份，可撤销一次。')) return;
    try { restoreSnapshot(localStorage, snapshot); location.reload(); }
    catch (error) { window.alert(`导入失败：${error instanceof Error ? error.message : '未知错误'}`); }
  });

  panel.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.hasAttribute('data-save-export')) {
      const blob = new Blob([exportSaveFile(localStorage)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = 'sanguo-yitianxia-save.json'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (button.hasAttribute('data-save-import')) { fileInput.click(); return; }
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
