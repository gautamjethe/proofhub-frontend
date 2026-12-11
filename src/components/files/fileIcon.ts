import { File as FileIcon, FileArchive, FileImage, FileSpreadsheet, FileText } from "lucide-react";

export const PREVIEWABLE = ["image/png", "image/jpeg", "image/gif", "image/webp"];

export function fileIcon(mime: string, name: string) {
  if (mime.startsWith("image/")) return FileImage;
  if (/sheet|excel|csv/.test(mime) || /\.(xlsx?|csv)$/i.test(name)) return FileSpreadsheet;
  if (/zip|compressed|tar|rar/.test(mime)) return FileArchive;
  if (mime.startsWith("text/") || /pdf|word|document/.test(mime)) return FileText;
  return FileIcon;
}

/** Files that can be put up for online proofing (image, PDF or video). */
export function proofKindOf(mime: string): "image" | "pdf" | "video" | null {
  if (/^image\/(png|jpeg|gif|webp)$/.test(mime)) return "image";
  if (mime === "application/pdf") return "pdf";
  if (/^video\/(mp4|webm|ogg|quicktime)$/.test(mime)) return "video";
  return null;
}
