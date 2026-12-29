export function isDuplicateKey(err) {
  return err?.code === 11000 || err?.cause?.code === 11000;
}
