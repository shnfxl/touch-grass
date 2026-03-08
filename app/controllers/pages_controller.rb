class PagesController < ApplicationController
  def home
    raw = params[:for].to_s.strip.gsub(/\A@+/, "")
    normalized = raw.gsub(/[^A-Za-z0-9_.-]/, "")[0, 32]
    @for_user = normalized.presence
  end
end
