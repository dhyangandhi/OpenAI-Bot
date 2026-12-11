import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
        maxlength: 200
    },
    passwordHash: {
        type: String,
        required: true,
    }
},{timestamps: true});

export const User = mongoose.model('User', UserSchema);