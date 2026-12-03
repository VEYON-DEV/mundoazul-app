// El número viaja de "celular" a "código" en memoria, no en la URL.
let pending: string | null = null;

export function setPendingPhone(phone: string): void {
  pending = phone;
}

export function getPendingPhone(): string | null {
  return pending;
}
