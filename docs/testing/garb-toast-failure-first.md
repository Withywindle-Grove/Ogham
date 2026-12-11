# Manual checks: garb-toast-failure-first

The failure toast is hard to bring up by hand (the patron must save while the garb doesn't), so the automated tests carry it. Look instead at the pictures:

1. Open the phone light picture and the tablet dark picture linked in the pull request.
2. The toast should say "Couldn't swap your patron's garb. Check your connection and try again." and nothing more: an error toast with the ✕ on a red disc, and no patron line after it (tr-20).
3. Nothing should be cut off, and the words should be readable in both themes.

Gallery pictures expected to change: none.
