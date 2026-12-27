#!/bin/bash
# test/app.sh <folder> <3|4|5>: a fresh Laravel app with Filament, this package, and one page that uses every option.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd); app=$1; v=$2
[ "$v" = 3 ] && laravel='^12.0' || laravel='^13.0'
composer create-project "laravel/laravel:$laravel" "$app" --prefer-dist --no-interaction --quiet
cd "$app"
composer config repositories.own "{\"type\":\"path\",\"url\":\"$here\",\"options\":{\"symlink\":false}}"
composer require "filament/filament:^$v.0" "snapapp/filament-image-annotation:@dev" -W --no-interaction --quiet
php artisan filament:install --panels --no-interaction --quiet
mkdir -p app/Filament/Pages
if [ "$v" = 3 ]; then ns='Filament\\Forms\\Form' form=Form set=schema set2=form view='static string'; else ns='Filament\\Schemas\\Schema' form=Schema set=components set2=schema view=string; fi
sed -e "s/__FORMNS__/$ns/" -e "s/__FORM__/$form/g" -e "s/__SET__/$set/" -e "s/__SET2__/$set2/" -e "s/__VIEW__/$view/" "$here/test/Test.php.txt" > app/Filament/Pages/Test.php
cp "$here/test/test.blade.php.txt" resources/views/test.blade.php
# The page is open to everybody: there is nobody to sign in.
perl -0pi -e 's/->login\(\)//; s/->authMiddleware\(\[.*?\]\)//s' app/Providers/Filament/AdminPanelProvider.php
php artisan migrate --force --quiet; php artisan storage:link --quiet; php artisan filament:assets --quiet
