from flask_login import current_user
from flask_wtf import FlaskForm
from wtforms import StringField, PasswordField
from wtforms.validators import DataRequired, Email, Length, ValidationError
from app.models import User, db
from .signup_form import MIN_PASSWORD_LENGTH


def _taken_by_someone_else(column, value):
    """True when another user (not the one logged in) already uses `value`."""
    other = db.session.scalar(
        db.select(User).where(column == value, User.id != current_user.id))
    return other is not None


def email_free(form, field):
    if _taken_by_someone_else(User.email, field.data):
        raise ValidationError('Email address is already in use.')


def username_free(form, field):
    if _taken_by_someone_else(User.username, field.data):
        raise ValidationError('Username is already in use.')


# Same limits as SignUpForm, but the uniqueness checks skip the current user
# so saving the form without changing the email or username still works.
class AccountForm(FlaskForm):
    username = StringField(
        'username', validators=[DataRequired(), Length(max=40), username_free])
    email = StringField(
        'email', validators=[DataRequired(), Length(max=255), Email(), email_free])
    first_name = StringField('first name', validators=[DataRequired(), Length(max=100)])
    last_name = StringField('last name', validators=[DataRequired(), Length(max=100)])


class ChangePasswordForm(FlaskForm):
    current_password = PasswordField('current password', validators=[DataRequired()])
    new_password = PasswordField('new password', validators=[
        DataRequired(), Length(min=MIN_PASSWORD_LENGTH, max=255)])


class DeleteAccountForm(FlaskForm):
    password = PasswordField('password', validators=[DataRequired()])
