# Image annotation for Rails

Paste a screenshot into a support ticket, cover a customer name and point to the error. The editor runs in the browser. Active Storage receives just the finished image. Works with Rails Action Text (Trix or Lexxy) and regular file fields.

![The editor open over a Rails form, with a card number covered and an error marked](https://raw.githubusercontent.com/founden-bot/rails_image_annotation/main/art/editor.png)

- **Use your existing Rails form.** Your models, controllers and strong parameters stay as they are. No migration, no Node, nothing from other servers.
- **Covered is covered.** Blur, mosaic and solid covers are painted new and hold nothing of what was under them.
- **Light.** About 4 KB on pages with the field, and 25 KB when somebody opens a picture.
- Works with `form_with`, Simple Form, Active Admin, direct uploads and Turbo, on Propshaft and Sprockets.
- 24 languages, mouse, pen and touch. Rails 7.0 and newer.

[Try the editor in your browser](https://snapapp.im/annotate/rails?utm_source=rubygems&utm_medium=readme&utm_campaign=action-text)

## Install

```bash
bundle add rails_image_annotation
```

## Action Text with Trix or Lexxy

In a form that already uses `form.rich_text_area :body` and a model with `has_rich_text :body`, change that field to:

```erb
<%= form.annotated_rich_text_area :body %>
```

Paste a PNG, JPEG or WebP screenshot into the message. **Done** inserts the edited file through your existing editor and starts its normal upload. **Cancel** discards the new image. The same applies to files added with the toolbar or dropped into the editor. Other fields, text, GIFs, SVGs, files already on the server and links to remote pictures keep their usual behavior.

Keep your current Action Text JavaScript and Active Storage setup. The helper uses whichever editor your Rails rich text helper renders. It listens for `trix-file-accept` and `lexxy:file-accept` on that field. Existing file restrictions apply again to the edited result. The editor loads from your own assets when needed. For a shorter toolbar, try:

```erb
<%= form.annotated_rich_text_area :body, tools: %w[arrow text redact],
      annotation: { redactStyle: "solid" }, placeholder: "Describe the problem" %>
```

Use a solid cover for private details. People decide which details to cover. Keep validating uploads on the server.

## Regular file fields

```erb
<%= form_with model: @ticket do |form| %>
  <%= form.image_annotation_field :screenshot %>
  <%= form.submit %>
<% end %>
```

```ruby
class Ticket < ApplicationRecord
  has_one_attached :screenshot
end
```

It takes the place of `file_field` in a form you already have, and brings its own script. A picture that the record already has can be marked up as well: the new one replaces it, and Active Storage deletes the old one in a background job.

```erb
<%= form.image_annotation_field :photos,
      multiple: true,
      open_on_add: true,                     # mark each picture before it is uploaded
      screen_capture: true,                  # a "Take a screenshot" button beside the field
      tools: %w[arrow box text redact],      # only these, in this order
      annotation: { cropRatio: "1:1" },      # anything else
      direct_upload: true %>
```

The tools are `select`, `arrow`, `line`, `box`, `ellipse`, `pen`, `highlight`, `text`, `step`, `redact`, `spotlight` and `crop`. Every other option of the editor goes in `annotation`: `color`, `colors`, `size`, `redactStyle` (`solid`, `mosaic` or `blur`), `cropRatio`, `cropRatios`, `output`, `theme` and `strings`. [What each one does](https://snapapp.im/annotate/docs?utm_source=rubygems&utm_medium=readme&utm_campaign=action-text). For every field at once, use `RailsImageAnnotation.options = { ... }` in an initializer.

### Simple Form, Active Admin and other form builders

Give their file input our attributes, and put the script once on the page:

```erb
<%= f.input :screenshot, as: :file, input_html: image_annotation_attributes(@ticket.screenshot) %>
<%= image_annotation_script %>
```

## Good to know

- **Stored pictures come through your app** (Active Storage's proxy), so a bucket needs no extra CORS rule for the editor. If your app replaces Active Storage's own routes, pass an address: `image_annotation_attributes("/tickets/1/screenshot")`.
- **Deleting the old picture** needs a running job queue, since Active Storage purges it later. With `open_on_add: true` there is no such file: only the finished picture is uploaded.
- **Several pictures**: with `has_many_attached`, people mark up the pictures they are adding. Stored ones have no button.
- **Content Security Policy**: everything comes from your own assets. Allow `img-src blob: data:`.
- **SVG and GIF** files stay ordinary uploads.

## License

The field is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A package, theme or starter kit that other developers build with | $1,490 once |

```bash
SNAPAPP_ANNOTATE_KEY=SA1...
```

[Get a license](https://snapapp.im/annotate/rails?utm_source=rubygems&utm_medium=readme&utm_campaign=action-text#license): the key arrives at once and works offline, and Stripe sends the invoice. Questions: hello@snapapp.im

## Tests

The browser tests use a Rails app with Active Storage. They check that Cancel sends no file and read back the pixels of the stored attachment after Done ([the tests](https://github.com/founden-bot/rails_image_annotation/tree/main/test)). The two scripts in `app/assets` are built from [snapapp-annotate](https://github.com/founden-bot/snapapp-annotate/tree/main/form-field).
