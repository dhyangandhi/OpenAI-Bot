import mongoose from 'mongoose';

export const connectDB = async () => {
    const mongoURI = process.env.MONGO_URI;
    if (!mongoURI) {
        console.error('MONGO_URI is not defined in the environment variables');
        process.exit(1);
    } try {
        mongoose.connection.on('connected', () => {
            console.log('Connected to MongoDB');
        });
        await mongoose.connect(mongoURI, {})
    } catch (error) {
        console.error('Error connecting to MongoDB:', error);
        process.exit(1);
    }
}
