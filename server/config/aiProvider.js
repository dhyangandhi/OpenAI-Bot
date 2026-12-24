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

