// Главният админ (Пламен). Само той може да добавя още устройства с код (2FA) към своя профил.
// Номерът на профила не е тайна – вече е в миграция 0011.
export const OWNER_ID = "d13fbfec-7660-4356-bd97-1452bf00e059";
export const isOwner = (id: string | null | undefined) => id === OWNER_ID;
