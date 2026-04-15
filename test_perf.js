function estimateTokenCount(text) {
    return Math.ceil(text.length / 4);
}
console.log(estimateTokenCount("This is a test."));
