import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { process } from "zod/v4/core";

export function getLanguageModel() {
    const apiKey = process.env.OPENROUTER_API_KEY;

    if(!apiKey) {
        console.log("OPENROUTER_API_KEY Not Provided");
    }
    const baseURL = process.env.OPENROUTER_API_KEY;
    const openrouter = createOpenRouter({apiKey, ...(baseURL ? {baseURL} : {})});

    return openrouter(process.env.OPENROUTER_MODEL_NAME);

}

export function getImageModel() {
    const apikey = process.env.OPENROUTER_API_KEY;

    if(!apikey) {
        console.log("OPENROUTER_API_KEY Not Provided");
    }

    const baseURL = process.env.OPENROUTER_BASE_URL;

    const openrouter = createOpenRouter({apiKey, ...(baseURL ? {baseURL} : {})});

    return openrouter.imageModel(process.env.OPENROTUER_IMAGE_MODEL)
}

