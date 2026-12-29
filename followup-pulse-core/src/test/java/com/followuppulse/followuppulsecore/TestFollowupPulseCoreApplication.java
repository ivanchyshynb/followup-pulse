package com.followuppulse.followuppulsecore;

import org.springframework.boot.SpringApplication;

public class TestFollowupPulseCoreApplication {

    public static void main(String[] args) {
        SpringApplication.from(FollowupPulseCoreApplication::main).with(TestcontainersConfiguration.class).run(args);
    }

}
