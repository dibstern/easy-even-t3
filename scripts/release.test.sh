#!/bin/bash
# Exercise the full npm entry point with isolated Git, npm and Even Hub stand-ins.
set -eu
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
npm_bin=$(command -v npm)
mkdir -p "$tmp/node_modules/.bin" "$tmp/scripts"
cp app.json package.json release-notes.json "$tmp"
cp scripts/release.mjs "$tmp/scripts/"
cd "$tmp"
cat > node_modules/.bin/git <<'SH'
#!/bin/sh
echo "git $*" >> calls
SH
cat > node_modules/.bin/npm <<'SH'
#!/bin/sh
echo "npm $*" >> calls
if [ "$scenario" = failpack ] && [ "$2" = beta:pack ]; then exit 2; fi
SH
cat > node_modules/.bin/evenhub <<'SH'
#!/bin/sh
echo "$*" >> calls
id=com.dibstern.tailtalk
case "$1" in
 ls)
   versions='[]'
   if [ -f uploaded ]; then
     channels='[]'
     if [ -f beta ]; then channels='["beta"]'; fi
     versions="[{\"version\":\"$version\",\"channels\":$channels}]"
   fi
   echo "{\"ok\":true,\"package_id\":\"$id\",\"versions\":$versions}";;
 upload)
   if [ "$scenario" = fail ]; then echo '{"ok":false,"message":"Denied"}'; exit 7; fi
   touch uploaded
   if [ "$scenario" = race ]; then echo '{"ok":false,"exit":4}'; exit 4; fi
   echo "{\"ok\":true,\"package_id\":\"$id\",\"version\":\"$version\"}";;
 promote)
   if [ "$scenario" != stale ]; then touch beta; fi
   echo '{"ok":true}';;
 *) exit 1;;
esac
SH
chmod +x node_modules/.bin/*
export version=$(node -p "require('./app.json').version")
notes=$(node -p "require('./release-notes.json')[process.env.version]")
for scenario in fresh existing live race fail failpack stale newer missing; do
  export scenario
  rm -f uploaded beta
  : > calls
  case "$scenario" in
    existing) touch uploaded;;
    live) touch uploaded beta;;
    newer) touch uploaded beta; export version=999.0.0;;
    missing) echo '{}' > release-notes.json;;
  esac
  result=0
  "$npm_bin" run beta:release > log 2>&1 || result=$?
  grep -q '^git pull --ff-only' calls
  grep -q '^npm ci --ignore-scripts' calls
  case "$scenario" in
    fail|failpack|stale|newer|missing)
      test "$result" != 0
      if grep -q 'beta:status' calls; then exit 1; fi
      if [ "$scenario" != stale ] && grep -q '^promote' calls; then exit 1; fi
      ;;
    *)
      test "$result" = 0 || { cat log; exit 1; }
      grep -q '^npm run beta:status' calls
      grep -q 'Confirmed Tailtalk' log
      if [ "$scenario" = live ]; then
        if grep -q '^promote' calls; then exit 1; fi
      else grep -q '^promote' calls; fi
      if [ "$scenario" = existing ] || [ "$scenario" = live ]; then
        if grep -Eq '^upload|beta:pack' calls; then exit 1; fi
      else grep -Fq -- "-m $notes --json" calls; fi
      ;;
  esac
  echo "Passed $scenario"
done
