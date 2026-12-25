# What agy starts where there is no Python to start, in KohakuTerrarium's app on a phone.
#   helper.sh mcp <channel file> <scope> <name>
#   helper.sh hook <channel file> <event> <allow|deny|ask>
# KohakuTerrarium does the work at the other end of the channel; this only carries lines.

role=$1 channel=$2

# {"decision": …} or {} when KohakuTerrarium does not answer.
give_up() {
    [[ $role == hook ]] || { echo "KohakuTerrarium is not reachable: $1" >&2; exit 1; }
    if [[ $event == PreToolUse ]]; then
        printf '{"decision":"%s","reason":"KohakuTerrarium did not answer this hook: %s"}' "$otherwise" "$1"
    else
        printf '{}'
    fi
    exit 0
}

if [[ $role == hook ]]; then
    event=$3 otherwise=${4:-deny}
    payload=$(cat)
    # A line break in JSON is never part of a text.
    payload=${payload//[$'\r\n']/ }
fi

{ info=$(<"$channel"); } 2>/dev/null || give_up "no channel file"
[[ $info =~ \"port\":\ *([0-9]+) ]] && port=${BASH_REMATCH[1]}
[[ $info =~ \"token\":\ *\"([A-Za-z0-9_-]+)\" ]] && token=${BASH_REMATCH[1]}
[[ $port && $token ]] || give_up "the channel file cannot be read"
{ exec 3<>"/dev/tcp/127.0.0.1/$port"; } 2>/dev/null || give_up "nobody answers"

if [[ $role == hook ]]; then
    printf '{"auth":"%s","role":"hook-line","event":"%s"}\n%s\n' "$token" "$event" "${payload:-{\}}" >&3
    read -r -t 10 welcome <&3
    [[ $welcome == *true* ]] || give_up "the channel refused the token"
    IFS= read -r -t 3600 answer <&3
    [[ $answer ]] || give_up "no answer"
    printf '%s' "$answer"
    exit 0
fi

printf '{"auth":"%s","role":"mcp","scope":"%s","name":"%s"}\n' "$token" "${3:-default}" "${4:-kt}" >&3
read -r -t 10 welcome <&3
[[ $welcome == *true* ]] || give_up "the channel refused the token"
# A command in the background has no stdin of its own.
exec 4<&0
{ cat <&4 >&3; kill $$ 2>/dev/null; } &
exec cat <&3 4<&-
