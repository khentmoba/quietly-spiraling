if (
  typeof process !== "undefined" &&
  typeof process.emitWarning !== "function"
) {
  (process as unknown as { emitWarning?: () => void }).emitWarning = () => {};
}
