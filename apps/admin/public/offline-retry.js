(() => {
  const retryButton = document.getElementById("offline-retry");
  if (!retryButton) {
    return;
  }
  retryButton.addEventListener("click", () => {
    window.location.reload();
  });
})();
