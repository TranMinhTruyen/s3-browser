package db

import (
	"bytes"
	"log/slog"
	"os/exec"
	"syscall"

	"golang.org/x/sys/windows"
)

// startErdRust mở exe và ghi stdin cho nó. Không dùng CommandContext: cửa sổ phải sống sau lời gọi và sau khi đóng app.
func startErdRust(logger *slog.Logger, exe string, args []string, stdin []byte) error {
	cmd := exec.Command(exe, args...)
	cmd.Stdin = bytes.NewReader(stdin)
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: windows.CREATE_NO_WINDOW}
	if err := cmd.Start(); err != nil {
		return err
	}

	go func() {
		if err := cmd.Wait(); err != nil {
			logger.Warn("rust erd exited with error", "error", err, "exitCode", cmd.ProcessState.ExitCode())
		}
	}()
	return nil
}
