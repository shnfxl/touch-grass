class PagesController < ApplicationController
  def home
    @for_user = params[:for].to_s.strip.gsub(/\A@+/, "")[0, 32]
  end
end
