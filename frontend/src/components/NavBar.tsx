import { useUser } from "../context/userContext";
import { useLogoutUser } from "../hooks/users";
import React from "react";
import { Box, Button } from "@mui/material";
import { Link as RouterLink, useLocation } from "react-router-dom";

const NavBar: React.FC = () => {
    const { user, logout } = useUser();
    const logoutMutation = useLogoutUser();
    const { pathname } = useLocation();
    const links = [
        { label: "Home", to: user ? "/topics" : "/", active: pathname === "/" },
        { label: "Topics", to: "/topics", active: pathname.startsWith("/topics") },
        { label: "Likes", to: "/likes", active: pathname === "/likes" },
        ...(user ? [{ label: "Profile", to: "/users/" + user, active: pathname === "/users/" + user }] : []),
    ];
    return (
        <Box component="aside" className="forum-sidebar">
            <Button component={RouterLink} to={user ? "/topics" : "/"} color="inherit" className="forum-brand">
                NUS Forum
            </Button>
            <Box component="nav" aria-label="Main navigation" className="forum-navigation">
                {links.map(({ label, to, active }) => (
                    <Button
                        key={label}
                        component={RouterLink}
                        to={to}
                        color="inherit"
                        aria-current={active ? "page" : undefined}
                        className={`forum-nav-link${active ? " is-active" : ""}`}
                    >
                        {label}
                    </Button>
                ))}
            </Box>
            {user ? (
                <Button
                    color="inherit"
                    className="forum-session"
                    onClick={() => {
                        logoutMutation.mutate();
                        logout();
                    }}
                >
                    Log out
                </Button>
            ) : (
                <Button
                    color="inherit"
                    className="forum-session"
                    component={RouterLink}
                    to="/login"
                    aria-current={pathname === "/login" ? "page" : undefined}
                >
                    Log in
                </Button>
            )}
        </Box>
    );
};

export default NavBar;
