from .db import db, utcnow, iso


class Comment(db.Model):
    __tablename__ = 'comments'
    # A comment belongs to exactly one thing: a route OR a workout. The
    # database enforces it (one of the two ids is NULL, the other is not), so
    # no code path or manual SQL can create a comment on both or on nothing.
    __table_args__ = (
        db.CheckConstraint('(route_id IS NULL) <> (workout_id IS NULL)',
                           name='ck_comments_exactly_one_target'),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    route_id = db.Column(db.Integer, db.ForeignKey('routes.id'), index=True)
    workout_id = db.Column(db.Integer, db.ForeignKey('workouts.id'), index=True)
    body = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, server_default=db.func.now())
    updated_at = db.Column(
        db.DateTime, default=utcnow, onupdate=utcnow, server_default=db.func.now())

    users = db.relationship("User", back_populates="comments", single_parent=True)
    routes = db.relationship("Route", back_populates="comments", single_parent=True)
    workouts = db.relationship('Workout', back_populates='comments', single_parent=True)

    def to_dict(self):
        """
        A comment belongs to a route (routeId) or a workout (workoutId). The
        ids come from the comment's own columns, so building this does not
        load the route / workout.
        """
        data = {
            'id': self.id,
            'userId': self.user_id,
            'body': self.body,
            'createdAt': iso(self.created_at),
            'user': {
                'username': self.users.username,
                'profilePicture': self.users.profile_picture,
            },
        }
        if self.route_id is not None:
            data['routeId'] = self.route_id
        else:
            data['workoutId'] = self.workout_id
        return data
