export interface ByteSource {
  readonly size: number;
  read(offset: number, length: number): Uint8Array;
}
