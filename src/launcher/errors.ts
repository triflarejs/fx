export type ExitCode = 0 | 1 | 2 | 130;

export type LauncherErrorCode =
  | 'FX_E_NOT_INSTALLED'
  | 'FX_E_NO_MATCH'
  | 'FX_E_NO_VERSION'
  | 'FX_E_BAD_VERSION'
  | 'FX_E_BAD_PIN'
  | 'FX_E_PIN_LATEST'
  | 'FX_E_NO_RELEASE_URL'
  | 'FX_E_MANIFEST'
  | 'FX_E_NO_ASSET'
  | 'FX_E_CHECKSUM'
  | 'FX_E_YANKED'
  | 'FX_E_LOCKED'
  | 'FX_E_UNINSTALL_RUNNING'
  | 'FX_E_UNSUPPORTED'
  | 'FX_E_CONFIG'
  | 'FX_E_LAUNCHER'
  | 'FX_E_USAGE';

export class LauncherError extends Error {
  readonly code: LauncherErrorCode;
  readonly exitCode: ExitCode;

  constructor(code: LauncherErrorCode, message: string, exitCode: ExitCode = 1) {
    super(message);
    this.name = 'LauncherError';
    this.code = code;
    this.exitCode = exitCode;
  }
}

export function usageError(message: string): LauncherError {
  return new LauncherError('FX_E_USAGE', message, 2);
}

export function notInstalled(version: string): LauncherError {
  return new LauncherError(
    'FX_E_NOT_INSTALLED',
    `Version ${version} is not installed. Run: fx self install ${version}`,
  );
}
