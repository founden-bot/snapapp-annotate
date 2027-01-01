#!/bin/bash
# test/app.sh <folder> <rails version> <propshaft|sprockets>: a fresh Rails app with Active Storage, this gem, and one form.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd); app=$1; v=$2; assets=$3
gem install --no-document rails -v "~> $v.0"
gem install --no-document simple_form
real=$(gem list -e rails --local | grep -oE "${v//./\\.}\.[0-9.]+" | head -1)
rails "_${real}_" new "$app" --skip-git --skip-bundle --skip-test --skip-javascript --skip-hotwire --skip-action-cable --skip-bootsnap --skip-jbuilder --database=sqlite3 --asset-pipeline="$assets" --quiet
cd "$app"
# Only what the form needs: no debugger, no deploy tools.
grep -vE '"(debug|web-console|brakeman|rubocop-rails-omakase|bundler-audit|kamal|thruster|solid_cache|solid_queue|solid_cable|image_processing|error_highlight)"' Gemfile > Gemfile.new && mv Gemfile.new Gemfile
printf 'gem "simple_form"\ngem "rails_image_annotation", path: "%s"\n' "$here" >> Gemfile
# concurrent-ruby 1.3.5 broke Rails 7.0, which no longer gets fixes.
[ "$v" = 7.0 ] && echo 'gem "concurrent-ruby", "< 1.3.5"' >> Gemfile
if [ "${TEST_EDITOR:-}" = lexxy ]; then echo 'gem "lexxy"' >> Gemfile; fi
bundle install --quiet
cp -R "$here/test/app/." .
# Rails before 8 lets two jobs that write to SQLite at the same time fail (SQLite3::BusyException), Active Storage's own among them: one after another here.
case "$v" in 7.*) ruby -pi -e 'puts $_; $_ = "  config.active_job.queue_adapter = :inline\n" if $_.start_with?("Rails.application.configure do"); $_ = "" unless $_.include?("queue_adapter = :inline")' config/environments/development.rb ;; esac
bin/rails active_storage:install
bin/rails action_text:install:migrations
if [ "${TEST_EDITOR:-}" = trix ]; then
  npm install --no-audit --no-fund --no-save trix
  cp node_modules/trix/dist/trix.umd.min.js public/trix.js
  cp "$(bundle show actiontext)/app/assets/javascripts/actiontext.js" public/actiontext.js
fi
bin/rails generate migration CreateTickets title:string
bin/rails db:migrate
