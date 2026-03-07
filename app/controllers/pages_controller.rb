class PagesController < ApplicationController
  def home
    @for_user = params[:for]
  end
end
