import mongoose from 'mongoose';

const fileRecordeSchema = new mongoose.Schema({
    userId: 
    { 
        type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true 

    },
    TaskId: 
    { 
        type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null, index: true 
    },
    botId:
    {
        type: mongoose.Schema.Types.ObjectId, ref: "Bot", default: null 
    },
    originalName:
    {
        type: String,
        required: true,
    },
    mimeType:
    {
        type: String,
        required: true
    },
    format: 
    {
        type: String,
        required: true
    },
    size: 
    {
        type: Number, 
        required: true
    },
    data: 
    {
        type: Buffer, 
        required: true, 
        select: false
    },
}, {timestamps: true})

fileRecordeSchema.index({ userId: 1, createdAt: -1 });

export const fileRecorde = mongoose.model("fileRecorde", fileRecordeSchema);