export interface DocumentMasterDataOption {
  id: string;
  name: string;
}

export function documentMasterDataPresentation(
  referenceId: string,
  options: readonly DocumentMasterDataOption[],
): string {
  const option = options.find((item) => item.id === referenceId);
  return option?.name ?? "Không xác định";
}
