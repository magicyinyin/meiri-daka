// Runs in a fresh, isolated journal. Exercise the same file input and form as a camera capture.
async function until(check) {
    for (let i = 0; i < 160; i++) {
        if (check()) return;
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    const message = document.querySelector("dialog[open] [data-error]")?.textContent;
    throw new Error("Timed out awaiting " + check.toString() + " " + (message || ""));
}
document.querySelector("[data-skip]").click();
document.querySelector("[data-next]").click();
document.querySelector('[data-mode="regular"]').click();
const camera = document.querySelector('input[data-meal-photo][capture="environment"]');
const meal = camera.dataset.photoField;
const sticker = document.createElement("img");
sticker.src = luoboSrc("bowl");
await sticker.decode();
const canvas = document.createElement("canvas");
canvas.width = canvas.height = 128;
const ctx = canvas.getContext("2d");
ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 128, 128);
ctx.drawImage(sticker, 12, 12, 104, 104);
const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg"));
const files = new DataTransfer();
files.items.add(new File([blob], "meal.jpg", {type: "image/jpeg"}));
camera.files = files.files;
camera.dispatchEvent(new Event("change", {bubbles: true}));
await until(() => document.querySelector(".meal-draft"));
if (document.querySelector("dialog[open]") || intakes(todayKey()).length || (await listGuestStickerEntries()).length) {
    throw Error("Unconfirmed photo opened an editor or changed the journal");
}
document.querySelector(".meal-draft").click();
await until(() => document.querySelector("dialog[open] input[name=dish]"));
function submitMeal(name) {
    const dish = document.querySelector("dialog[open] input[name=dish]");
    dish.value = name;
    dish.dispatchEvent(new Event("input", {bubbles: true}));
    dish.form.requestSubmit();
}
submitMeal("面包");
await until(() => !document.querySelector("dialog[open], .meal-draft") && document.querySelector(".meal-entry"));
if (!document.querySelector(".meal-camera").textContent.includes("补一份")) throw Error("Missing append action");
document.querySelector('[data-food="meal"]').click();
submitMeal("鸡蛋");
await until(() => document.querySelectorAll(".meal-entry").length === 2);
const names = intakes(todayKey()).map(row => row.name);
if (names.length !== 2 || !names.includes("面包") || !names.includes("鸡蛋")) throw Error("Second portion replaced the first");
const photos = await listGuestStickerEntries();
if (!photos.some(p => p.blob.size > 0 && p.day === todayKey())) throw Error("Meal sticker missing");
const backup = await createGuestBackup(db, photos);
const parsed = await readGuestBackup(backup);
if (!parsed || !backup.size) throw Error("Could not round trip backup");
document.querySelector('[data-tab="journal"]').click();
await until(() => document.querySelector("img.journal-thumb"));
return meal;
