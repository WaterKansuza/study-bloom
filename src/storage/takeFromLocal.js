export function takeFromLocal(id) {
    const storedString = localStorage.getItem(id);
    const parsedObject = JSON.parse(storedString);
    return parsedObject;
}