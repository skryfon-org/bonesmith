# Records docs/demo.gif with https://github.com/charmbracelet/vhs. Run it from an empty directory.
# The install wait is cut, and the test runner's header is scrolled off the top.
Output demo.gif
Set Shell "bash"
Set FontSize 20
Set Width 1200
Set Height 680
Set Padding 28
Set TypingSpeed 45ms
Set Theme "Catppuccin Mocha"
Hide
Type `export npm_config_yes=true PS1='$ ' PROMPT_COMMAND='[ -d my-lib ] && printf "\e[14S\e[14A" && unset PROMPT_COMMAND'; clear`
Enter
Sleep 500ms
Show
Type "npm create bonesmith@latest my-lib"
Sleep 400ms
Enter
Wait+Screen@60s /Project type/
Sleep 900ms
Down
Sleep 700ms
Enter
Wait+Screen /Toolchain/
Sleep 900ms
Enter
Wait+Screen /UI library/
Sleep 1100ms
Enter
Wait+Screen /Styling/
Sleep 1100ms
Enter
Wait+Screen /Package manager/
Sleep 900ms
Enter
Sleep 1500ms
Hide
Wait+Screen@240s /Next: cd my-lib/
Sleep 500ms
Show
Sleep 3s
Type "cd my-lib && ls .kiro/*"
Sleep 300ms
Enter
Sleep 5s
