import { getMimeType, sanitizeFilenameWithExtension } from "../data/assets.js";
import { FileRecord } from "../models/FileRecorde.js";
export async function readPrivateFile(fileRecord) {
    if (!fileRecord) {
        throw new Error ("file record is required.");
    }
    if (fileRecord.data && Buffer.isBuffer(fileRecord.data)){
        return fileRecord.data;
    }
    
    const doc = await FileRecord.findById(fileRecord._id).select("+data");

    if (!doc?.data) {
        throw new Error ("file content not found in database.");
    }
    return doc.data;

}

export async function deletePrivateFile(fileRecord) {
    if (!fileRecord?._id) return;
    await FileRecord.deleteOne({_id: fileRecord._id})
}

export async function savePrivateFile({ userId, taskId = null, botId = null, originalName, orginalName, buffer, mimeType, format }) {
    if (!buffer || !Buffer.isBuffer(buffer)) {
        throw new Error("A valid buffer is required.");
    }

    const { safeName, format: resolvedFormat } = sanitizeFilenameWithExtension(originalName ?? orginalName, format || "txt");

    return FileRecord.create({
        userId,
        taskId,
        botId,
        originalName: safeName,
        mimeType: mimeType || getMimeType(safeName),
        format: resolvedFormat,
        size: buffer.length,
        data: buffer,
    });
}