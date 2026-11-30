#!/bin/zsh
# Render every film shot (EEVEE), then assemble. Logs to render/films.log
cd "$(dirname $0)/.."
for f in prologue interlude ending; do
  blender -b --factory-startup --python blender/cutscenes.py -- $f >> render/films.log 2>&1
  echo "DONE $f $(date)" >> render/films.log
done
echo ALLDONE >> render/films.log
