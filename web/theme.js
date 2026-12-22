(function () {
  var modeKey = "hly_mode";
  var themeKey = "hly_theme";
  var bgKey = "hly_mountains";
  var moodKey = "hly_mood";
  var validThemes = {
    burgundy: 1,
    tianshan: 1,
    pine: 1,
    amber: 1,
    ink: 1,
  };
  var mode = "light";
  var theme = "burgundy";
  var mountains = "on";
  var mood = "on";
  try {
    var savedMode = localStorage.getItem(modeKey);
    if (savedMode === "dark") mode = "dark";
    var savedTheme = localStorage.getItem(themeKey);
    if (savedTheme && validThemes[savedTheme]) theme = savedTheme;
    var savedBg = localStorage.getItem(bgKey);
    if (savedBg === "off") mountains = "off";
    var savedMood = localStorage.getItem(moodKey);
    if (savedMood === "off") mood = "off";
  } catch (e) {}
  var root = document.documentElement;
  root.setAttribute("data-mode", mode);
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-mountains", mountains);
  root.setAttribute("data-mood", mood);
  var cs = document.querySelector('meta[name="color-scheme"]');
  if (cs) cs.setAttribute("content", mode);
  var tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.setAttribute("content", mode === "dark" ? "#121012" : "#F6F4F4");
})();
