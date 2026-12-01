#!/usr/bin/env bash
# scene.sh title "line" "line" ...                  -> a title card
# scene.sh code "header" file a:b [file a:b ...]     -> a header and code from one or more files
# scene.sh header "header"                           -> only a header, before a command
mode=$1; shift
clear
case "$mode" in
  title)
    printf '\n\n\n'
    first=1
    for line in "$@"; do
      if [ $first = 1 ]; then printf '      \e[1;36m%s\e[0m\n\n' "$line"; first=0; else printf '      \e[0;37m%s\e[0m\n' "$line"; fi
    done
    ;;
  code)
    printf '\e[1;36m%s\e[0m\n' "$1"; shift
    while [ $# -ge 2 ]; do
      batcat --style=numbers,header-filename,grid --color=always --paging=never --wrap=never --theme=OneHalfDark -r "$2" "$1"
      shift 2
    done
    ;;
  header)
    printf '\e[1;36m%s\e[0m\n\n' "$1"
    ;;
esac
