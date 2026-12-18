// Fail fast with a clear message if the emulators are not running.
module.exports = async () => {
  for (const [name, url] of [
    ["Auth", "http://127.0.0.1:9099/"],
    ["Firestore", "http://127.0.0.1:8080/"],
  ]) {
    try {
      await fetch(url);
    } catch {
      throw new Error(`The Firebase ${name} emulator is not running. Use \`npm test\` in e2e/ (it starts them).`);
    }
  }
};
