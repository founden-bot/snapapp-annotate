class TicketsController < ApplicationController
  def new = @ticket = Ticket.new
  def edit = @ticket = Ticket.find(params[:id])

  def show
    ticket = Ticket.find(params[:id])
    return redirect_to(edit_ticket_path(ticket)) unless request.format.json?

    render json: { picture: ticket.screenshot.attached? ? rails_storage_proxy_path(ticket.screenshot) : nil, files: ActiveStorage::Blob.count }
  end

  def create = redirect_to(edit_ticket_path(Ticket.create!(allowed)))

  def update
    ticket = Ticket.find(params[:id])
    ticket.update!(allowed)
    redirect_to edit_ticket_path(ticket)
  end

  private

  def allowed = params.require(:ticket).permit(:title, :screenshot)
end
