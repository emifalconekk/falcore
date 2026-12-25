export const copyText = (text: string): Promise<void> => navigator.clipboard.writeText(text);

/** Copies something that still has to be fetched. Safari only allows it when the copy starts inside the tap itself. */
export async function copyLater(text: Promise<string>): Promise<void> {
  const blob = text.then((t) => new Blob([t], { type: 'text/plain' }));
  await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
}
