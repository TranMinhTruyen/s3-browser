const vscode = require('vscode');

const DEBOUNCE_MS = 500;

function activate(context) {
  let timer;
  const recheck = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        await vscode.commands.executeCommand('rust-analyzer.clearFlycheck');
        await vscode.commands.executeCommand('rust-analyzer.runFlycheck');
      } catch (err) {
        vscode.window.showWarningMessage(`rust-analyzer recheck: ${err.message}`);
      }
    }, DEBOUNCE_MS);
  };

  const watcher = vscode.workspace.createFileSystemWatcher('**/tools/vscode-ra-recheck/.signal');
  watcher.onDidCreate(recheck);
  watcher.onDidChange(recheck);
  context.subscriptions.push(watcher, { dispose: () => clearTimeout(timer) });
}

module.exports = { activate };
