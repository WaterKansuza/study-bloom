import * as mammoth from "mammoth";

export async function extractQuestion(file) {

    const arrayBuffer = await file.arrayBuffer();

    const result = await mammoth.extractRawText({
        arrayBuffer
    });

    return result.value;
}