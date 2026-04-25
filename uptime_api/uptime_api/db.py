from uptime_api.models.settings import Settings


class Database:
    def __init__(self):
        self.services = []
        self.users = []
        self.checks = []
        self.events = []
        self.events_id = 1
        self.maintenance_windows = []
        self.maintenance_id = 1
        self.settings = Settings()


db = Database()
