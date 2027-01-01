Rails.application.routes.draw do
  root "tickets#new"
  get "compose", to: "tickets#compose"
  get "first", to: "tickets#new", defaults: { first: true }
  get "simple", to: "tickets#new", defaults: { simple: true }
  get ":id/edit", to: "tickets#edit", constraints: { id: /\d+/ }, as: :edit_ticket
  get ":id", to: "tickets#show", constraints: { id: /\d+/ }, as: :ticket
  resources :tickets, only: %i[create update]
end
