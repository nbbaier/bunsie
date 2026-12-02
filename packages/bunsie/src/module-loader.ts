let moduleLoadVersion = 0;

export function bumpModuleLoadVersion() {
  moduleLoadVersion += 1;
}

export function loadModule<T>(filePath: string): Promise<T> {
  const separator = filePath.includes("?") ? "&" : "?";
  return import(`${filePath}${separator}v=${moduleLoadVersion}`) as Promise<T>;
}
